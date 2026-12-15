import { ModelHardwareForm } from '@/components/organisms/model-hardware-form'
import { ModelInferenceForm } from '@/components/organisms/model-inference-form'
import { ModelRetrievalForm } from '@/components/organisms/model-retrieval-form'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

export function ModelParametersTabs({
  formData,
  onChange,
  onCheckboxChange,
  className,
}) {
  return (
    <Tabs defaultValue="hardware" className={cn('w-full flex-col', className)}>
      <TabsList className="grid w-full grid-cols-3">
        <TabsTrigger className="w-full" value="hardware">
          Hardware
        </TabsTrigger>
        <TabsTrigger className="w-full" value="retrieval">
          Retrieval
        </TabsTrigger>
        <TabsTrigger className="w-full" value="generation">
          Generation
        </TabsTrigger>
      </TabsList>

      <TabsContent value="hardware" className="pt-4">
        <ModelHardwareForm
          formData={formData}
          onChange={onChange}
          onCheckboxChange={onCheckboxChange}
        />
      </TabsContent>

      <TabsContent value="retrieval" className="pt-4">
        <ModelRetrievalForm formData={formData} onChange={onChange} />
      </TabsContent>

      <TabsContent value="generation" className="pt-4">
        <ModelInferenceForm formData={formData} onChange={onChange} />
      </TabsContent>
    </Tabs>
  )
}
