import {updateSetting} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

/** Saves one key in the settings table and refreshes every reader of it. */
export function useSettingMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({key, value}: {key: string; value: string}) => updateSetting(key, value),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.settings})
      toast.success('Setting updated')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
}
